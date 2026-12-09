FROM php:8.3-apache

RUN docker-php-ext-install pdo_mysql \
    && a2enmod rewrite

COPY . /var/www/html/
RUN printf 'upload_max_filesize=5M\npost_max_size=6M\n' > /usr/local/etc/php/conf.d/uploads.ini

ENV APACHE_DOCUMENT_ROOT=/var/www/html/public

RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' \
    /etc/apache2/sites-available/000-default.conf \
    /etc/apache2/apache2.conf \
    && printf '<Directory /var/www/html/public>\n    AllowOverride All\n    Require all granted\n</Directory>\n' >> /etc/apache2/apache2.conf \
    && mkdir -p /var/www/html/storage/sessions \
    && chown -R www-data:www-data /var/www/html/storage

EXPOSE 80

CMD ["sh", "-c", "if [ \"${APP_ENV:-}\" = production ] && [ -n \"${DB_HOST:-}\" ]; then php /var/www/html/setup.php --schema-only || exit 1; fi; exec apache2-foreground"]
